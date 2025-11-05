    create database food_drone;
    use food_drone;
    -- =========================
    -- 1. Customer Table
    -- =========================
    CREATE TABLE Customer (
        CustomerID INT PRIMARY KEY AUTO_INCREMENT,
        Name VARCHAR(100) NOT NULL,
        Phone VARCHAR(15) UNIQUE,
        Email VARCHAR(100) UNIQUE,
        Address VARCHAR(255)
    );
    desc customer;

    -- =========================
    -- 2. Restaurant Table
    -- =========================
    CREATE TABLE Restaurant (
        RestaurantID INT PRIMARY KEY AUTO_INCREMENT,
        Name VARCHAR(100) NOT NULL,
        Location VARCHAR(100),
        Contact VARCHAR(15)
    );
    desc restaurant;
    -- =========================
    -- 3. MenuItem Table
    -- =========================
    CREATE TABLE MenuItem (
        ItemID INT PRIMARY KEY AUTO_INCREMENT,
        Name VARCHAR(100) NOT NULL,
        Description TEXT,
        Price DECIMAL(8,2) NOT NULL,
        RestaurantID INT NOT NULL,
        FOREIGN KEY (RestaurantID) REFERENCES Restaurant(RestaurantID)
            ON DELETE CASCADE
    );
    desc menuItem;

    -- =========================
    -- 4. DeliveryLocation Table
    -- =========================
    CREATE TABLE DeliveryLocation (
        LocationID INT PRIMARY KEY AUTO_INCREMENT,
        CustomerID INT NOT NULL,
        Latitude DECIMAL(10,6),
        Longitude DECIMAL(10,6),
        BuildingName VARCHAR(100),
        FloorNumber INT,
        BuildingHeight DECIMAL(6,2),
        Landmark VARCHAR(100),
        FOREIGN KEY (CustomerID) REFERENCES Customer(CustomerID)
            ON DELETE CASCADE
    );
    desc deliveryLocation;
    -- =========================
    -- 5. Order Table
    -- =========================
    CREATE TABLE Orders (
        OrderID INT PRIMARY KEY AUTO_INCREMENT,
        OrderDate DATETIME DEFAULT CURRENT_TIMESTAMP,
        TotalAmount DECIMAL(10,2),
        Status VARCHAR(20),
        CustomerID INT NOT NULL,
        RestaurantID INT NOT NULL,
        LocationID INT NOT NULL,
        FOREIGN KEY (CustomerID) REFERENCES Customer(CustomerID)
            ON DELETE CASCADE,
        FOREIGN KEY (RestaurantID) REFERENCES Restaurant(RestaurantID)
            ON DELETE CASCADE,
        FOREIGN KEY (LocationID) REFERENCES DeliveryLocation(LocationID)
            ON DELETE CASCADE
    );
    desc orders;
    -- =========================
    -- 6. OrderDetails (Weak Entity)
    -- =========================
    CREATE TABLE OrderDetails (
        OrderID INT,
        ItemID INT,
        Quantity INT NOT NULL,
        PRIMARY KEY (OrderID, ItemID),
        FOREIGN KEY (OrderID) REFERENCES Orders(OrderID)
            ON DELETE CASCADE,
        FOREIGN KEY (ItemID) REFERENCES MenuItem(ItemID)
            ON DELETE CASCADE
    );
    desc orderDetails;
    -- =========================
    -- 7. Drone Table
    -- =========================
    CREATE TABLE Drone (
        DroneID INT PRIMARY KEY AUTO_INCREMENT,
        Model VARCHAR(50),
        Capacity DECIMAL(6,2),
        MaxHeight DECIMAL(6,2),
        MaxRange DECIMAL(6,2),
        Status VARCHAR(20)
    );
    desc drone;
    -- =========================
    -- 8. Delivery Table
    -- =========================
    CREATE TABLE Delivery (
        DeliveryID INT PRIMARY KEY AUTO_INCREMENT,
        StartTime DATETIME,
        EndTime DATETIME,
        Status VARCHAR(20),
        OrderID INT UNIQUE,   -- ensures 1:1 relationship with Orders
        DroneID INT,
        FOREIGN KEY (OrderID) REFERENCES Orders(OrderID)
            ON DELETE CASCADE,
        FOREIGN KEY (DroneID) REFERENCES Drone(DroneID)
            ON DELETE SET NULL
    );
    desc delivery;
    -- =========================
    -- 9. Payment Table
    -- =========================
    CREATE TABLE Payment (
        PaymentID INT PRIMARY KEY AUTO_INCREMENT,
        Method VARCHAR(50),
        Status VARCHAR(20),
        Amount DECIMAL(10,2),
        OrderID INT UNIQUE,   -- ensures 1:1 relationship with Orders
        FOREIGN KEY (OrderID) REFERENCES Orders(OrderID)
            ON DELETE CASCADE
    );
    desc payment;

    show tables;



    -- ==============================
    -- Insert Data into Customer
    -- ==============================
    INSERT INTO Customer (Name, Phone, Email, Address)
    VALUES 
    ('Ravi Kumar', '9876543210', 'ravi@gmail.com', 'Bangalore'),
    ('Sneha R', '9123456780', 'sneha@gmail.com', 'Bangalore');


    -- ==============================
    -- Insert Data into Restaurant
    -- ==============================
    INSERT INTO Restaurant (Name, Location, Contact)
    VALUES 
    ('Spice Garden', 'Bangalore', '9000001111'),
    ('Food Hub', 'Bangalore', '9112223334');


    -- ==============================
    -- Insert Data into MenuItem
    -- ==============================
    INSERT INTO MenuItem (Name, Description, Price, RestaurantID)
    VALUES 
    ('Paneer Butter Masala', 'Rich paneer curry', 180.00, 1),
    ('Veg Biryani', 'Hyderabadi style biryani', 200.00, 2),
    ('Chicken Tikka Masala', 'Spicy chicken curry', 250.00, 1),
    ('Mutton Biryani', 'Flavorful mutton biryani', 300.00, 2);

    -- ==============================
    -- Insert Data into DeliveryLocation
    -- ==============================
    INSERT INTO DeliveryLocation (CustomerID, Latitude, Longitude, BuildingName, FloorNumber, BuildingHeight, Landmark)
    VALUES 
    (1, 12.9716, 77.5946, 'Sky Heights', 5, 25.5, 'Near MG Road'),
    (2, 17.3850, 78.4867, 'Sunrise Towers', 10, 35.2, 'Opposite City Mall'),
    (3, 28.6139, 77.2090, 'Green Residency', 3, 15.0, 'Next to Central Park');


    -- ==============================
    -- Insert Data into Orders
    -- ==============================
    INSERT INTO Orders (TotalAmount, Status, CustomerID, RestaurantID, LocationID)
    VALUES 
    (380.00, 'Confirmed', 1, 1, 1),
    (200.00, 'Confirmed', 2, 2, 2);

    -- ==============================
    -- Insert Data into OrderDetails
    -- ==============================
    INSERT INTO OrderDetails (OrderID, ItemID, Quantity)
    VALUES 
    (1, 1, 2),
    (2, 2, 1);

    -- ==============================
    -- Insert Data into Drone
    -- ==============================
    INSERT INTO Drone (Model, Capacity, MaxHeight, MaxRange, Status)
    VALUES 
    ('DJI-MiniPro', 5.5, 100.0, 10.0, 'Available'),
    ('AeroFly-X2', 8.0, 120.0, 15.0, 'Available');


    -- ==============================
    -- Insert Data into Delivery
    -- ==============================
    INSERT INTO Delivery (StartTime, EndTime, Status, OrderID, DroneID)
    VALUES 
    (NOW(), NOW() + INTERVAL 30 MINUTE, 'Completed', 1, 1),
    (NOW(), NOW() + INTERVAL 45 MINUTE, 'In Transit', 2, 2);


    -- ==============================
    -- Insert Data into Payment
    -- ==============================
    INSERT INTO Payment (Method, Status, Amount, OrderID)
    VALUES 
    ('UPI', 'Completed', 380.00, 1),
    ('Credit Card', 'Completed', 200.00, 2);


    -- Add sample restaurants
    INSERT INTO Restaurant (Name, Location, Contact) VALUES 
    ('Spice Garden', 'Bangalore', '9876543210'),
    ('Food Hub', 'Bangalore', '9876543211'),
    ('Tasty Bites', 'Bangalore','9876543212');

    -- Add sample menu items
    INSERT INTO MenuItem (Name, Description, Price, RestaurantID) VALUES
    ('Butter Chicken', 'Creamy chicken curry', 320.00, 1),
    ('Paneer Tikka', 'Grilled cottage cheese', 280.00, 1),
    ('Biryani', 'Fragrant rice dish', 350.00, 2),
    ('Pizza', 'Classic margherita', 299.00, 3);

    -- Add delivery locations
    INSERT INTO DeliveryLocation (CustomerID, BuildingName, Address) VALUES
    (1, 'Tech Park A', 'Whitefield, Bangalore'),
    (1, 'Home', 'HSR Layout, Bangalore'),
    (2, 'Office Complex', 'Anna Nagar, Chennai');





    USE food_drone;

    -- ================================================
    -- TRIGGERS
    -- ================================================

    -- 1. Update Drone status when a new Delivery is inserted
    DELIMITER $$
    CREATE TRIGGER trg_update_drone_status_on_start
    AFTER INSERT ON Delivery
    FOR EACH ROW
    BEGIN
        UPDATE Drone
        SET Status = 'In Use'
        WHERE DroneID = NEW.DroneID;
    END $$
    DELIMITER ;

    -- 2. Update Drone back to 'Available' when Delivery is Completed
    DELIMITER $$
    CREATE TRIGGER trg_drone_available_on_complete
    AFTER UPDATE ON Delivery
    FOR EACH ROW
    BEGIN
        IF NEW.Status = 'Completed' THEN
            UPDATE Drone
            SET Status = 'Available'
            WHERE DroneID = NEW.DroneID;
        END IF;
    END $$
    DELIMITER ;

    -- 3. Auto-update total amount in Orders when OrderDetails are added
    DELIMITER $$
    CREATE TRIGGER trg_update_order_total
    AFTER INSERT ON OrderDetails
    FOR EACH ROW
    BEGIN
        UPDATE Orders
        SET TotalAmount = (
            SELECT SUM(od.Quantity * m.Price)
            FROM OrderDetails od
            JOIN MenuItem m ON od.ItemID = m.ItemID
            WHERE od.OrderID = NEW.OrderID
        )
        WHERE OrderID = NEW.OrderID;
    END $$
    DELIMITER ;


    -- ================================================
    -- STORED PROCEDURES
    -- ================================================

    -- 1. Assign Drone Automatically to Order
    DELIMITER $$
    CREATE PROCEDURE AssignDroneToOrder(IN p_orderID INT)
    BEGIN
        DECLARE v_droneID INT;

        SELECT DroneID INTO v_droneID
        FROM Drone
        WHERE Status = 'Available'
        ORDER BY MaxRange DESC
        LIMIT 1;

        IF v_droneID IS NOT NULL THEN
            INSERT INTO Delivery (StartTime, Status, OrderID, DroneID)
            VALUES (NOW(), 'In Transit', p_orderID, v_droneID);

            UPDATE Drone SET Status = 'In Use' WHERE DroneID = v_droneID;
        ELSE
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'No available drones!';
        END IF;
    END $$
    DELIMITER ;

    -- 2. Process Payment for Order
    DELIMITER $$
    CREATE PROCEDURE MakePayment(
        IN p_orderID INT,
        IN p_amount DECIMAL(10,2),
        IN p_method VARCHAR(50)
    )
    BEGIN
        INSERT INTO Payment (OrderID, Amount, Method, Status)
        VALUES (p_orderID, p_amount, p_method, 'Completed');

        UPDATE Orders SET Status = 'Paid' WHERE OrderID = p_orderID;
    END $$
    DELIMITER ;


    -- ================================================
    -- USER-DEFINED FUNCTION
    -- ================================================
    DELIMITER $$
    CREATE FUNCTION DroneLoadUtilization(p_droneID INT, p_orderID INT)
    RETURNS DECIMAL(5,2)
    DETERMINISTIC
    BEGIN
        DECLARE v_load DECIMAL(6,2);
        DECLARE v_capacity DECIMAL(6,2);

        SELECT SUM(m.Price * od.Quantity)
        INTO v_load
        FROM OrderDetails od
        JOIN MenuItem m ON od.ItemID = m.ItemID
        WHERE od.OrderID = p_orderID;

        SELECT Capacity INTO v_capacity
        FROM Drone WHERE DroneID = p_droneID;

        RETURN (v_load / v_capacity) * 100;
    END $$
    DELIMITER ;


    -- ================================================
    -- COMPLEX QUERIES
    -- ================================================

    -- 1. Top 3 customers by total spending
    SELECT c.Name, SUM(p.Amount) AS TotalSpent
    FROM Customer c
    JOIN Orders o ON c.CustomerID = o.CustomerID
    JOIN Payment p ON o.OrderID = p.OrderID
    GROUP BY c.CustomerID
    ORDER BY TotalSpent DESC
    LIMIT 3;

    -- 2. Active deliveries with drone and order details
    SELECT d.DeliveryID, dr.Model, dr.Status AS DroneStatus,
        o.OrderID, o.Status AS OrderStatus, d.Status AS DeliveryStatus
    FROM Delivery d
    JOIN Drone dr ON d.DroneID = dr.DroneID
    JOIN Orders o ON d.OrderID = o.OrderID
    WHERE d.Status != 'Completed';

    -- 3. Average building height by city
    SELECT r.Location AS City, AVG(dl.BuildingHeight) AS AvgHeight
    FROM DeliveryLocation dl
    JOIN Orders o ON dl.LocationID = o.LocationID
    JOIN Restaurant r ON o.RestaurantID = r.RestaurantID
    GROUP BY r.Location;

    -- 4. Orders without drone delivery (pickup)
    SELECT o.OrderID, c.Name, o.Status
    FROM Orders o
    JOIN Customer c ON o.CustomerID = c.CustomerID
    WHERE o.OrderID NOT IN (SELECT OrderID FROM Delivery);

    -- 5. Drones that completed more than 5 deliveries
    SELECT d.DroneID, dr.Model, COUNT(*) AS TotalDeliveries
    FROM Delivery d
    JOIN Drone dr ON d.DroneID = dr.DroneID
    GROUP BY d.DroneID
    HAVING TotalDeliveries > 5;



    show tables;
    select * from customer;
    select * from delivery;
    select * from deliveryLocation;
    select * from drone;
    select * from menuitem;
    select * from orderdetails;
    select * from orders;
    select * from payment;
    select * from restaurant;
